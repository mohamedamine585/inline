import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { SessionsDataService } from './sessions-data.service';
import type { SessionRequest } from './session.types';

function sessionCookie(cookieHeader: string | undefined): string | undefined {
  const pair = cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('inline_session='));
  return pair
    ? decodeURIComponent(pair.slice('inline_session='.length))
    : undefined;
}

@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly data: SessionsDataService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const authorization = request.headers['authorization'];
    const bearer =
      typeof authorization === 'string' && authorization.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length)
        : undefined;
    const token =
      bearer ??
      sessionCookie(
        typeof request.headers['cookie'] === 'string'
          ? request.headers['cookie']
          : undefined,
      );
    if (!token) return true;

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const row = await this.data.findSessionAuth(tokenHash);
    if (!row)
      throw new UnauthorizedException('The session is invalid or expired.');
    if (!row.deleted_at) request.sessionId = row.session_id;
    if (row.user_id && row.email) {
      request.auth = {
        userId: row.user_id,
        sessionId: row.session_id,
        email: row.email,
      };
    }
    await this.data.touchSessionLastSeen(row.session_id);
    return true;
  }
}
