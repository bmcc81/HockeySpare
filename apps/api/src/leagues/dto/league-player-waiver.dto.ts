import { Transform } from 'class-transformer';
import { Equals, IsNotEmpty, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AcceptPlayerWaiverDto {
  @Equals(true, { message: 'You have to accept the waiver.' })
  waiverAccepted!: boolean;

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
}
