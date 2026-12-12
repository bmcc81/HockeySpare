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
  CreateLeagueOfficialDto,
  CreateLeagueQualificationDto,
  SetQualificationRecordDto,
  UpdateLeagueQualificationDto,
} from '../dto/league-qualification.dto';
import { LeagueQualificationsService } from './league-qualifications.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

@Controller('leagues/:leagueId')
@UseGuards(JwtAuthGuard)
export class LeagueQualificationsController {
  constructor(private readonly qualifications: LeagueQualificationsService) {}

  /** League managers: every qualification and who holds it. */
  @Get('qualifications')
  overview(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.qualifications.overview(this.userId(req), leagueId);
  }

  /** A player's own qualifications. */
  @Get('my-qualifications')
  mine(@Req() req: AuthRequest, @Param('leagueId') leagueId: string) {
    return this.qualifications.mine(this.userId(req), leagueId);
  }

  @Post('qualifications')
  create(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateLeagueQualificationDto,
  ) {
    return this.qualifications.createQualification(this.userId(req), leagueId, dto);
  }

  @Patch('qualifications/:qualificationId')
  update(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('qualificationId') qualificationId: string,
    @Body() dto: UpdateLeagueQualificationDto,
  ) {
    return this.qualifications.setRequired(this.userId(req), leagueId, qualificationId, dto.required);
  }

  @Delete('qualifications/:qualificationId')
  remove(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('qualificationId') qualificationId: string,
  ) {
    return this.qualifications.deleteQualification(this.userId(req), leagueId, qualificationId);
  }

  @Put('qualifications/:qualificationId/records')
  setRecord(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('qualificationId') qualificationId: string,
    @Body() dto: SetQualificationRecordDto,
  ) {
    return this.qualifications.setRecord(this.userId(req), leagueId, qualificationId, dto);
  }

  @Delete('qualification-records/:recordId')
  removeRecord(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('recordId') recordId: string,
  ) {
    return this.qualifications.deleteRecord(this.userId(req), leagueId, recordId);
  }

  @Post('officials')
  createOfficial(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Body() dto: CreateLeagueOfficialDto,
  ) {
    return this.qualifications.createOfficial(this.userId(req), leagueId, dto);
  }

  @Delete('officials/:officialId')
  removeOfficial(
    @Req() req: AuthRequest,
    @Param('leagueId') leagueId: string,
    @Param('officialId') officialId: string,
  ) {
    return this.qualifications.deleteOfficial(this.userId(req), leagueId, officialId);
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
