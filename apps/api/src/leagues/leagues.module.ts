import { PlayerHighlightsModule } from '../modules/player-highlights/player-highlights.module';
import { Module } from '@nestjs/common';
import { LeaguesController } from './leagues.controller';
import { LeaguesService } from './leagues.service';
import { LeagueImportController } from './import/league-import.controller';
import { LeagueImportService } from './import/league-import.service';
import { PublicLeagueController } from './public/public-league.controller';
import { PublicLeagueService } from './public/public-league.service';
import { EmailModule } from '../modules/email/email.module';

@Module({
  controllers: [LeaguesController, LeagueImportController, PublicLeagueController],
  providers: [LeaguesService, LeagueImportService, PublicLeagueService],
  imports: [EmailModule, PlayerHighlightsModule],
})
export class LeaguesModule {}
