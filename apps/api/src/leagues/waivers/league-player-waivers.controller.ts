import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AcceptPlayerWaiverDto } from '../dto/league-player-waiver.dto';
import { LeaguePlayerWaiversService } from './league-player-waivers.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('leagues/:leagueId')
@UseGuards(JwtAuthGuard)
export class LeaguePlayerWaiversController {
  constructor(private readonly waivers: LeaguePlayerWaiversService) {}

  /** A player's own waiver page. */
  @Get('player-waiver')
  offer(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.waivers.offer(this.userId(req), leagueId);
  }

  @Post('player-waiver')
  accept(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: AcceptPlayerWaiverDto,
  ) {
    return this.waivers.accept(this.userId(req), leagueId, dto);
  }

  /** League managers: who has confirmed. */
  @Get('player-waivers')
  list(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.waivers.list(this.userId(req), leagueId);
  }

  @Post('player-waivers/remind')
  remind(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.waivers.remind(this.userId(req), leagueId);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
