import { Module } from '@nestjs/common';
import { SuspensionLookupService } from './suspension-lookup.service';

@Module({
  providers: [SuspensionLookupService],
  exports: [SuspensionLookupService],
})
export class SuspensionsModule {}
