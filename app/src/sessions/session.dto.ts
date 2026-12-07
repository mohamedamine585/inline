import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSessionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title?: string;
}

export class UpdateSessionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;
}

export class UpdateProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  display_name!: string;
}

export class CreateMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20_000)
  content!: string;
}

export class CreateScriptDto {
  @IsIn(['class', 'activity'])
  type!: 'class' | 'activity';

  @IsString()
  @MinLength(1)
  @MaxLength(30_000)
  source!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  prompt?: string;
}
