import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RequestLinkDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;
}

export class VerifyLinkDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token!: string;
}
