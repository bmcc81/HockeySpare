import { IsBoolean } from 'class-validator';

export class SetLeagueVisibilityDto {
  @IsBoolean()
  isPublic!: boolean;
}
