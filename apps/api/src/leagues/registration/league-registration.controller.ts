import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import {
  CreateDiscountCodeDto,
  SaveRegistrationSettingsDto,
  SetDiscountCodeActiveDto,
} from '../dto/league-registration.dto';
import { LeagueRegistrationService } from './league-registration.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('leagues/:leagueId/registration')
@UseGuards(JwtAuthGuard)
export class LeagueRegistrationController {
  constructor(private readonly registration: LeagueRegistrationService) {}

  @Get()
  get(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.registration.get(this.userId(req), leagueId);
  }

  @Put()
  save(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: SaveRegistrationSettingsDto,
  ) {
    return this.registration.save(this.userId(req), leagueId, dto);
  }

  @Post('codes')
  createCode(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateDiscountCodeDto,
  ) {
    return this.registration.createCode(this.userId(req), leagueId, dto);
  }

  @Patch('codes/:id')
  setCodeActive(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('id') id: string,
    @Body() dto: SetDiscountCodeActiveDto,
  ) {
    return this.registration.setCodeActive(this.userId(req), leagueId, id, dto.active);
  }

  @Delete('codes/:id')
  removeCode(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('id') id: string,
  ) {
    return this.registration.removeCode(this.userId(req), leagueId, id);
  }

  @Post('stripe/connect')
  connectStripe(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.registration.connectStripe(this.userId(req), leagueId);
  }

  @Post('stripe/refresh')
  refreshStripe(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.registration.refreshStripe(this.userId(req), leagueId);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
