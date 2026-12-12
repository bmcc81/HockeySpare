import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateLeagueQualificationDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsIn(['PLAYER', 'OFFICIAL'])
  appliesTo!: 'PLAYER' | 'OFFICIAL';

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

export class UpdateLeagueQualificationDto {
  @IsBoolean()
  required!: boolean;
}

export class SetQualificationRecordDto {
  @IsOptional()
  @IsString()
  memberId?: string;

  @IsOptional()
  @IsString()
  officialId?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  grantedOn?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  expiresOn?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class CreateLeagueOfficialDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  kind?: string | null;
}
