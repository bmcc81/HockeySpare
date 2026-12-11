import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

export class SaveLineupDto {
  /** Team members who will play. Replaces whatever was picked before. */
  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  memberIds!: string[];
}
