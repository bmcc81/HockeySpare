import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class AskHelpDto {
  @IsString()
  @MaxLength(500)
  question!: string;

  /** Language of the question and of the answer. English when left out. */
  @IsOptional()
  @IsIn(['en', 'fr'])
  lang?: 'en' | 'fr';
}
