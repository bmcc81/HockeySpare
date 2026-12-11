import { PlayerHighlightsModule } from '../modules/player-highlights/player-highlights.module';
import { Module } from '@nestjs/common';
import { LeaguesController } from './leagues.controller';
import { LeaguesService } from './leagues.service';
import { LeagueImportController } from './import/league-import.controller';
import { LeagueImportService } from './import/league-import.service';
import { PublicLeagueController } from './public/public-league.controller';
import { PublicLeagueService } from './public/public-league.service';
import { LeagueAnnouncementsController } from './announcements/league-announcements.controller';
import { LeagueAnnouncementsService } from './announcements/league-announcements.service';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { EmailModule } from '../modules/email/email.module';

@Module({
  controllers: [LeaguesController, LeagueImportController, PublicLeagueController, LeagueAnnouncementsController],
  providers: [LeaguesService, LeagueImportService, PublicLeagueService, LeagueAnnouncementsService],
  imports: [EmailModule, NotificationsModule, PlayerHighlightsModule],
})
export class LeaguesModule {}
