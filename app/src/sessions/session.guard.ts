import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import type { SessionRequest } from './session.types';

function sessionCookie(cookieHeader: string | undefined): string | undefined {
  const pair = cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('inline_session='));
  return pair ? decodeURIComponent(pair.slice('inline_session='.length)) : undefined;
}

@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly database: DatabaseService) {}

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
        typeof request.headers['cookie'] === 'string' ? request.headers['cookie'] : undefined,
      );
    if (!token) return true;

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const result = await this.database.inline.query<{
      user_id: string | null;
      session_id: string;
      email: string | null;
      deleted_at: Date | null;
    }>(
      `SELECT s.user_id, s.id AS session_id, u.email, s.deleted_at
       FROM inline_sessions s
       LEFT JOIN inline_users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND s.revoked_at IS NULL`,
      [tokenHash],
    );
    const row = result.rows[0];
    if (!row) throw new UnauthorizedException('The session is invalid or expired.');
    if (!row.deleted_at) request.sessionId = row.session_id;
    if (row.user_id && row.email) {
      request.auth = { userId: row.user_id, sessionId: row.session_id, email: row.email };
    }
    await this.database.inline.query(
      'UPDATE inline_sessions SET last_seen_at = now() WHERE id = $1',
      [row.session_id],
    );
    return true;
  }
}
