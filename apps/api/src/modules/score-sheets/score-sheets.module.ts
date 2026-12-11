import { Module } from '@nestjs/common';
import { ScoreSheetsController } from './score-sheets.controller';
import { ScoreSheetsService } from './score-sheets.service';
import { SuspensionsModule } from '../suspensions/suspensions.module';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  imports: [SuspensionsModule],
  controllers: [ScoreSheetsController],
  providers: [ScoreSheetsService, PrismaService],
})
export class ScoreSheetsModule {}
