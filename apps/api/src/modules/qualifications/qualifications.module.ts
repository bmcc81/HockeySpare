import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { QualificationLookupService } from './qualification-lookup.service';

@Module({
  imports: [PrismaModule],
  providers: [QualificationLookupService],
  exports: [QualificationLookupService],
})
export class QualificationsModule {}
