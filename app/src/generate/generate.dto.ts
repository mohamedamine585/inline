import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class GenerateDto {
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  prompt!: string;

  @IsIn(['class', 'activity'])
  type!: 'class' | 'activity';
}