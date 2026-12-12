import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class QuoteSignupDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  code?: string | null;
}

export class CreateLeagueSignupDto extends QuoteSignupDto {
  @IsString()
  @IsNotEmpty()
  teamId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  contactName!: string;

  @Transform(trim)
  @IsEmail()
  @MaxLength(200)
  contactEmail!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactPhone!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  contactPosition?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  emergencyName!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  emergencyPhone!: string;

  /** The captain must tick the waiver. */
  @Equals(true, { message: 'You must accept the waiver to register.' })
  waiverAccepted!: boolean;
}

export class VerifySignupPaymentDto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;
}

export class CancelLeagueRegistrationDto {
  /** Refund the deposit to the card it was paid with. Defaults to true. */
  @IsOptional()
  @IsBoolean()
  refundDeposit?: boolean;
}
