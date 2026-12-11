import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { SaveLineupDto } from './dto/save-lineup.dto';
import { LineupsService } from './lineups.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('lineups/games/:gameId/teams/:teamId')
@UseGuards(JwtAuthGuard)
export class LineupsController {
  constructor(private readonly lineups: LineupsService) {}

  @Get()
  get(@Req() req: AuthRequest, @Param('gameId') gameId: string, @Param('teamId') teamId: string) {
    return this.lineups.get(this.userId(req), gameId, teamId);
  }

  @Put()
  save(
    @Req() req: AuthRequest,
    @Param('gameId') gameId: string,
    @Param('teamId') teamId: string,
    @Body() dto: SaveLineupDto,
  ) {
    return this.lineups.save(this.userId(req), gameId, teamId, dto.memberIds);
  }

  @Post('confirm')
  confirm(
    @Req() req: AuthRequest,
    @Param('gameId') gameId: string,
    @Param('teamId') teamId: string,
  ) {
    return this.lineups.confirm(this.userId(req), gameId, teamId);
  }

  @Delete('confirm')
  reopen(
    @Req() req: AuthRequest,
    @Param('gameId') gameId: string,
    @Param('teamId') teamId: string,
  ) {
    return this.lineups.reopen(this.userId(req), gameId, teamId);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
