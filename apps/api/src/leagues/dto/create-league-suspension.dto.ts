import { Transform } from 'class-transformer';
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateLeagueSuspensionDto {
  @IsString()
  @IsNotEmpty()
  memberId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  /** Suspended for this many of the team's games. Give this or `endsOn`, or neither. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  games?: number;

  /** Last day of the suspension (YYYY-MM-DD), inclusive. */
  @IsOptional()
  @IsDateString()
  endsOn?: string;

  /** First day. Today if left out. */
  @IsOptional()
  @IsDateString()
  startsOn?: string;
}
