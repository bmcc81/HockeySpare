import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
// import { AiService, GenerateSpareMessageResponse } from './ai.service';
import { GenerateSpareMessageDto } from './dto/generate-spare-message.dto';
// import { HelpAnswerResponse } from './dto/help-answer-response.dto';
import { RewriteMessageDto } from './dto/rewrite-message.dto';
import { AskHelpDto } from './dto/ask-help.dto';
import { AiService } from './ai.service';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('generate-spare-message')
  generateSpareMessage(@Body() dto: GenerateSpareMessageDto) {
    return this.aiService.generateSpareMessage(dto);
  }

  /** Admins only: re-seeding costs embedding work, so it is not open to the public. */
  @UseGuards(JwtAuthGuard)
  @Post('help/seed')
  async seedHelpArticles(
    @Req() req: { user?: { id?: string; sub?: string } },
  ) {
    await this.aiService.assertAppAdmin(req.user?.id ?? req.user?.sub);
    return this.aiService.seedHelpArticles();
  }

  /** Public: the Help page reads this without an account. */
  @Get('help/articles')
  listHelpArticles(@Query('lang') lang?: string) {
    return this.aiService.listHelpArticles(lang === 'fr' ? 'fr' : 'en');
  }

  @Post('help/ask')
  askHelp(@Body() dto: AskHelpDto) {
    return this.aiService.askHelp(dto);
  }

  @Post('rewrite-message')
  rewriteMessage(@Body() dto: RewriteMessageDto) {
    return this.aiService.rewriteMessage(dto);
  }
}
