import { Controller, Get, Header, Param } from '@nestjs/common';
import { PublicLeagueService } from './public-league.service';

/** The public league page's data. No login: a league has to turn it on first. */
@Controller('public/leagues')
export class PublicLeagueController {
  constructor(private readonly publicLeague: PublicLeagueService) {}

  @Get(':id')
  @Header('Cache-Control', 'public, max-age=30')
  get(@Param('id') id: string) {
    return this.publicLeague.get(id);
  }
}
