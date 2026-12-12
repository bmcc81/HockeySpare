import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const MAX_CENTS = 10_000_000; // $100,000

export class SaveRegistrationSettingsDto {
  @IsBoolean()
  isOpen!: boolean;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  seasonFeeCents!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  depositCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  instalment1Cents?: number | null;

  @IsOptional()
  @IsDateString()
  instalment1DueAt?: string | null;

  @IsOptional()
  @IsDateString()
  instalment2DueAt?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20000)
  waiverText?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  teamLimit?: number | null;
}

export class CreateDiscountCodeDto {
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  percentOff?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  amountOffCents?: number | null;

  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  maxUses?: number | null;
}

export class SetDiscountCodeActiveDto {
  @IsBoolean()
  active!: boolean;
}

