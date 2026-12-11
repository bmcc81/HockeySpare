import { PlayerHighlightsModule } from '../modules/player-highlights/player-highlights.module';
import { Module } from '@nestjs/common';
import { LeaguesController } from './leagues.controller';
import { LeaguesService } from './leagues.service';
import { LeagueImportController } from './import/league-import.controller';
import { LeagueImportService } from './import/league-import.service';
import { EmailModule } from '../modules/email/email.module';

@Module({
  controllers: [LeaguesController, LeagueImportController],
  providers: [LeaguesService, LeagueImportService],
  imports: [EmailModule, PlayerHighlightsModule],
})
export class LeaguesModule {}
