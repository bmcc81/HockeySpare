import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SuspensionsModule } from '../suspensions/suspensions.module';
import { QualificationsModule } from '../qualifications/qualifications.module';
import { LineupsController } from './lineups.controller';
import { LineupsService } from './lineups.service';

@Module({
  imports: [PrismaModule, NotificationsModule, SuspensionsModule, QualificationsModule],
  controllers: [LineupsController],
  providers: [LineupsService],
  exports: [LineupsService],
})
export class LineupsModule {}
