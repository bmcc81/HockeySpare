import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import {
  CreateLeagueAnnouncementDto,
  SetAnnouncementPinnedDto,
} from '../dto/create-league-announcement.dto';
import { LeagueAnnouncementsService } from './league-announcements.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('leagues/:leagueId/announcements')
@UseGuards(JwtAuthGuard)
export class LeagueAnnouncementsController {
  constructor(private readonly announcements: LeagueAnnouncementsService) {}

  @Get()
  list(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.announcements.list(this.userId(req), leagueId);
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateLeagueAnnouncementDto,
  ) {
    return this.announcements.create(this.userId(req), leagueId, dto);
  }

  @Patch(':id/pin')
  setPinned(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('id') id: string,
    @Body() dto: SetAnnouncementPinnedDto,
  ) {
    return this.announcements.setPinned(this.userId(req), leagueId, id, dto.pinned);
  }

  @Delete(':id')
  remove(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('id') id: string,
  ) {
    return this.announcements.remove(this.userId(req), leagueId, id);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
