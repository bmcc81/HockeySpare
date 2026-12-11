import { BadRequestException, Controller, Get, Param, Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { LeaguesService } from '../leagues.service';
import { MAX_FILE_BYTES } from '../../common/spreadsheet-import/types';
import { LeagueImportService } from './league-import.service';
import { ImportLang, importMessage } from './league-import-messages';

const TEMPLATE_FILE = 'league-import-template.xlsx';

@Controller('leagues/:id/import')
@UseGuards(JwtAuthGuard)
export class LeagueImportController {
  constructor(
    private readonly importer: LeagueImportService,
    private readonly leagues: LeaguesService,
  ) {}

  /** The blank template, for league managers. */
  @Get('template')
  async template(@Req() req: { user: { id?: string; sub?: string } }, @Param('id') leagueId: string, @Res({ passthrough: true }) res: Response) {
    await this.leagues.assertUserIsLeagueManager(req.user.id ?? req.user.sub!, leagueId);
    const bytes = await readFile(join(__dirname, TEMPLATE_FILE));
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${TEMPLATE_FILE}"`,
    });
    return new StreamableFile(bytes);
  }

  /** Previews (dryRun=true) or applies a filled-in template. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  async importFile(
    @Req() req: { user: { id?: string; sub?: string } },
    @Param('id') leagueId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('dryRun') dryRun?: string,
    @Query('timeZone') timeZone?: string,
    @Query('lang') lang?: string,
    @Query('sendInvites') sendInvites?: string,
  ) {
    const language: ImportLang = lang === 'fr' ? 'fr' : 'en';
    if (!file?.buffer) throw new BadRequestException(importMessage(language, 'noFile'));

    return this.importer.run({
      userId: req.user.id ?? req.user.sub!,
      leagueId,
      file: file.buffer,
      timeZone: timeZone || 'UTC',
      dryRun: dryRun === 'true',
      sendInvites: sendInvites === 'true',
      lang: language,
    });
  }
}
