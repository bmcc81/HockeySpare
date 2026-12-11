import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { ImportLang, importMessage } from './import-messages';
import { TournamentsService } from '../tournaments.service';
import { TournamentImportService } from './tournament-import.service';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface AuthRequest {
  user?: { id?: string; sub?: string };
}

@Controller('tournaments/:id/import')
export class TournamentImportController {
  constructor(
    private readonly importer: TournamentImportService,
    private readonly tournaments: TournamentsService,
  ) {}

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }

  /** The blank workbook organizers fill in. */
  @UseGuards(JwtAuthGuard)
  @Get('template')
  async template(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    await this.tournaments.assertCanManageTournament(this.userId(req), id);

    res.set({
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': 'attachment; filename="hockeyspare-tournament-template.xlsx"',
    });

    return new StreamableFile(await readFile(join(__dirname, 'tournament-import-template.xlsx')));
  }

  /**
   * Reads an uploaded workbook. With `dryRun=true` it only reports what would
   * happen; otherwise it imports it. `timeZone` is the arena's IANA zone (the
   * browser sends its own), used to turn "14:30" into a real moment.
   */
  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  run(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('dryRun') dryRun?: string,
    @Query('timeZone') timeZone?: string,
    @Query('lang') lang?: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const importLang: ImportLang = lang === 'fr' ? 'fr' : 'en';

    if (!file) {
      throw new BadRequestException(importMessage(importLang, 'noFile'));
    }

    return this.importer.run({
      userId: this.userId(req),
      tournamentId: id,
      file: file.buffer,
      timeZone: timeZone || 'UTC',
      dryRun: dryRun === 'true',
      lang: importLang,
    });
  }
}
