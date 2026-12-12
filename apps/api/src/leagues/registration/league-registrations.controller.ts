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
import {
  CancelLeagueRegistrationDto,
  CreateLeagueSignupDto,
  QuoteSignupDto,
  VerifySignupPaymentDto,
} from '../dto/league-signup.dto';
import { LeagueRegistrationsService } from './league-registrations.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

/** Captains sign a team up and pay; league managers see the list. */
@Controller()
@UseGuards(JwtAuthGuard)
export class LeagueRegistrationsController {
  constructor(private readonly registrations: LeagueRegistrationsService) {}

  @Get('leagues/:leagueId/signup')
  offer(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.registrations.offer(this.userId(req), leagueId);
  }

  @Post('leagues/:leagueId/signup/quote')
  quote(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: QuoteSignupDto,
  ) {
    return this.registrations.quote(this.userId(req), leagueId, dto.code);
  }

  @Post('leagues/:leagueId/signup')
  create(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateLeagueSignupDto,
  ) {
    return this.registrations.create(this.userId(req), leagueId, dto);
  }

  @Post('league-registrations/payments/:paymentId/checkout')
  checkout(@Req() req: AuthRequest, @Param('paymentId') paymentId: string) {
    return this.registrations.checkout(this.userId(req), paymentId);
  }

  @Post('league-registrations/verify')
  verify(@Req() req: AuthRequest, @Body() dto: VerifySignupPaymentDto) {
    return this.registrations.verify(this.userId(req), dto.sessionId);
  }

  @Post('league-registrations/payments/:paymentId/mark-paid')
  markPaid(@Req() req: AuthRequest, @Param('paymentId') paymentId: string) {
    return this.registrations.markPaid(this.userId(req), paymentId);
  }

  @Post('league-registrations/:registrationId/cancel')
  cancel(
    @Req() req: AuthRequest,
    @Param('registrationId') registrationId: string,
    @Body() dto: CancelLeagueRegistrationDto,
  ) {
    return this.registrations.cancel(this.userId(req), registrationId, dto.refundDeposit ?? true);
  }

  @Get('leagues/:leagueId/registrations')
  list(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.registrations.list(this.userId(req), leagueId);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
