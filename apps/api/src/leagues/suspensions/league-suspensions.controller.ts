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
import { CreateLeagueSuspensionDto } from '../dto/create-league-suspension.dto';
import { LeagueSuspensionsService } from './league-suspensions.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('leagues/:leagueId/suspensions')
@UseGuards(JwtAuthGuard)
export class LeagueSuspensionsController {
  constructor(private readonly suspensions: LeagueSuspensionsService) {}

  @Get()
  list(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.suspensions.list(this.userId(req), leagueId);
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateLeagueSuspensionDto,
  ) {
    return this.suspensions.create(this.userId(req), leagueId, dto);
  }

  @Patch(':id/lift')
  lift(@Req() req: AuthRequest, @Param('leagueId') leagueId: string, @Param('id') id: string) {
    return this.suspensions.lift(this.userId(req), leagueId, id);
  }

  @Delete(':id')
  remove(@Req() req: AuthRequest, @Param('leagueId') leagueId: string, @Param('id') id: string) {
    return this.suspensions.remove(this.userId(req), leagueId, id);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
