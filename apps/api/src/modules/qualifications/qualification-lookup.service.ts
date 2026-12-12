import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { isHeld, qualificationState } from '../../leagues/qualifications/qualification-rules';

/** Which required qualifications players are missing. Used by the lineup picker (a warning only). */
@Injectable()
export class QualificationLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /** For each team member who lacks a valid required qualification: its names. Others are left out. */
  async missingFor(memberIds: string[], now: Date = new Date()): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (!memberIds.length) return result;

    const members = await this.prisma.teamMember.findMany({
      where: { id: { in: memberIds }, team: { leagueId: { not: null } } },
      select: { id: true, team: { select: { leagueId: true } } },
    });
    const leagueIds = [...new Set(members.map((m) => m.team.leagueId!).filter(Boolean))];
    if (!leagueIds.length) return result;

    const required = await this.prisma.leagueQualification.findMany({
      where: { leagueId: { in: leagueIds }, appliesTo: 'PLAYER', required: true },
      select: { id: true, name: true, leagueId: true },
      orderBy: { name: 'asc' },
    });
    if (!required.length) return result;

    const records = await this.prisma.leagueQualificationRecord.findMany({
      where: { memberId: { in: members.map((m) => m.id) }, qualificationId: { in: required.map((q) => q.id) } },
      select: { memberId: true, qualificationId: true, expiresOn: true },
    });
    const byKey = new Map(records.map((r) => [`${r.memberId}:${r.qualificationId}`, r]));

    for (const m of members) {
      const missing = required
        .filter((q) => q.leagueId === m.team.leagueId)
        .filter((q) => !isHeld(qualificationState(byKey.get(`${m.id}:${q.id}`), now)))
        .map((q) => q.name);
      if (missing.length) result.set(m.id, missing);
    }
    return result;
  }
}
