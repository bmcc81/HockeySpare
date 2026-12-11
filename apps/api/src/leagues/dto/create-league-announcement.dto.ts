import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateLeagueAnnouncementDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  /** In-app notification to everyone in the league. On unless turned off. */
  @IsOptional()
  @IsBoolean()
  notifyByApp?: boolean;

  /** Email to everyone in the league who has an address. Off unless turned on. */
  @IsOptional()
  @IsBoolean()
  notifyByEmail?: boolean;
}

export class SetAnnouncementPinnedDto {
  @IsBoolean()
  pinned!: boolean;
}
