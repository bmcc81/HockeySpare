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
import { LeagueSuspensionsController } from './suspensions/league-suspensions.controller';
import { LeagueSuspensionsService } from './suspensions/league-suspensions.service';
import { SuspensionsModule } from '../modules/suspensions/suspensions.module';
import { EmailModule } from '../modules/email/email.module';
import { StripeModule } from '../modules/stripe/stripe.module';
import { LeagueRegistrationController } from './registration/league-registration.controller';
import { LeagueRegistrationService } from './registration/league-registration.service';
import { LeagueRegistrationsController } from './registration/league-registrations.controller';
import { LeagueRegistrationsService } from './registration/league-registrations.service';
import { LeaguePlayerWaiversController } from './waivers/league-player-waivers.controller';
import { LeaguePlayerWaiversService } from './waivers/league-player-waivers.service';
import { LeagueRegistrationReminderScheduler } from './registration/league-registration-reminder.scheduler';
import { LeagueTeamRemovalService } from './league-team-removal.service';
import { LeagueQualificationsController } from './qualifications/league-qualifications.controller';
import { LeagueQualificationsService } from './qualifications/league-qualifications.service';
import { LeagueQualificationReminderScheduler } from './qualifications/league-qualification-reminder.scheduler';

@Module({
  controllers: [LeaguesController, LeagueImportController, PublicLeagueController, LeagueAnnouncementsController, LeagueSuspensionsController, LeagueRegistrationController, LeagueRegistrationsController, LeaguePlayerWaiversController, LeagueQualificationsController],
  providers: [LeaguesService, LeagueImportService, PublicLeagueService, LeagueAnnouncementsService, LeagueSuspensionsService, LeagueRegistrationService, LeagueRegistrationsService, LeagueRegistrationReminderScheduler, LeaguePlayerWaiversService, LeagueTeamRemovalService, LeagueQualificationsService, LeagueQualificationReminderScheduler],
  exports: [LeagueRegistrationsService],
  imports: [EmailModule, StripeModule, NotificationsModule, SuspensionsModule, PlayerHighlightsModule],
})
export class LeaguesModule {}
