import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RequestLinkDto, VerifyLinkDto } from './auth.dto';
import { AuthService, SESSION_COOKIE } from './auth.service';

function requestToken(request: Request): string | undefined {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (cookie) return decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
  const authorization = request.headers.authorization;
  return authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : undefined;
}

function userAgent(request: Request): string | undefined {
  return request.headers['user-agent'];
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('request-link')
  requestLink(@Body() dto: RequestLinkDto, @Req() request: Request) {
    return this.authService.requestLink(dto.email, request.ip, userAgent(request));
  }

  @Post('verify')
  async verify(
    @Body() dto: VerifyLinkDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.authService.verifyLink(
      dto.token,
      request.ip,
      userAgent(request),
      requestToken(request),
    );
    response.cookie(SESSION_COOKIE, session.token, this.authService.cookieOptions());
    return { user: { id: session.userId, email: session.email } };
  }

  @Get('me')
  async me(@Req() request: Request) {
    const token = requestToken(request);
    if (!token) throw new UnauthorizedException('Sign in to continue.');
    const user = await this.authService.findUser(token);
    if (!user) throw new UnauthorizedException('The session is invalid or expired.');
    return { user };
  }

  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(requestToken(request), request.ip, userAgent(request));
    response.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: this.authService.cookieOptions().secure,
      sameSite: 'lax',
      path: '/',
    });
    return { message: 'Signed out.' };
  }
}
