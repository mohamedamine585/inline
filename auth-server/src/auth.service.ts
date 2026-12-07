import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { DatabaseService } from './database.service';

export const SESSION_COOKIE = 'inline_session';
const LINK_TTL_MINUTES = 15;
const SESSION_TTL_DAYS = 30;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly mailer: Transporter | undefined;
  private readonly webOrigin: string;
  private readonly mailFrom: string;
  private readonly secureCookies: boolean;

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const password = config.get<string>('SMTP_PASS');
    if (host) {
      this.mailer = nodemailer.createTransport({
        host,
        port: Number(config.get<string>('SMTP_PORT') ?? 587),
        secure: config.get<string>('SMTP_SECURE') === 'true',
        auth: user && password ? { user, pass: password } : undefined,
      });
    }
    this.webOrigin = (config.get<string>('WEB_ORIGIN') ?? 'http://localhost:4001').replace(
      /\/$/,
      '',
    );
    this.mailFrom = config.get<string>('SMTP_FROM') ?? 'Inline <no-reply@inline.local>';
    const cookieSecure = config.get<string>('COOKIE_SECURE');
    this.secureCookies =
      cookieSecure === 'true' ||
      (config.get<string>('NODE_ENV') === 'production' && cookieSecure !== 'false');
  }

  async requestLink(emailInput: string, ip: string | undefined, userAgent: string | undefined) {
    if (!this.mailer) {
      throw new ServiceUnavailableException('Email delivery is not configured.');
    }

    const email = emailInput.trim().toLowerCase();
    const rawToken = randomBytes(32).toString('hex');
    const result = await this.database.auth.query<{ id: string }>(
      `INSERT INTO auth_users (id, email)
       VALUES ($1, $2)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id`,
      [randomUUID(), email],
    );
    const user = result.rows[0];
    if (!user) throw new Error('Unable to create or load auth user.');

    await this.database.auth.query(
      `INSERT INTO auth_credentials
         (user_id, verification_token_hash, verification_expires_at, updated_at)
       VALUES ($1, $2, now() + ($3 * interval '1 minute'), now())
       ON CONFLICT (user_id) DO UPDATE SET
         verification_token_hash = EXCLUDED.verification_token_hash,
         verification_expires_at = EXCLUDED.verification_expires_at,
         updated_at = now()`,
      [user.id, hashToken(rawToken), LINK_TTL_MINUTES],
    );
    await this.writeAudit(user.id, 'verification_link_requested', ip, userAgent);

    const link = `${this.webOrigin}/#token=${rawToken}`;
    await this.mailer.sendMail({
      from: this.mailFrom,
      to: email,
      subject: 'Your Inline sign-in link',
      text: `Use this link to verify your email and sign in to Inline. It expires in ${LINK_TTL_MINUTES} minutes:\n\n${link}`,
      html: `<p>Use this link to verify your email and sign in to Inline. It expires in ${LINK_TTL_MINUTES} minutes.</p><p><a href="${link}">Verify email and sign in</a></p>`,
    });
    return { message: 'If that email can receive sign-in links, one is on its way.' };
  }

  async verifyLink(
    token: string,
    ip: string | undefined,
    userAgent: string | undefined,
    guestSessionToken: string | undefined,
  ): Promise<{ token: string; userId: string; email: string }> {
    const client = await this.database.auth.connect();
    let user: { id: string; email: string } | undefined;
    try {
      await client.query('BEGIN');
      const result = await client.query<{ id: string; email: string }>(
        `SELECT u.id, u.email
         FROM auth_credentials c
         JOIN auth_users u ON u.id = c.user_id
         WHERE c.verification_token_hash = $1
           AND c.verification_expires_at > now()
         FOR UPDATE OF c, u`,
        [hashToken(token)],
      );
      user = result.rows[0];
      if (!user) throw new UnauthorizedException('The sign-in link is invalid or expired.');

      await client.query(
        'UPDATE auth_users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1',
        [user.id],
      );
      await client.query(
        `UPDATE auth_credentials
         SET verification_token_hash = NULL, verification_expires_at = NULL, updated_at = now()
         WHERE user_id = $1`,
        [user.id],
      );
      await client.query(
        `INSERT INTO auth_audit (id, user_id, action, ip_address, user_agent)
         VALUES ($1, $2, 'email_verified', $3, $4)`,
        [randomUUID(), user.id, ip ?? null, userAgent ?? null],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (!user) throw new UnauthorizedException('The sign-in link is invalid or expired.');
    await this.database.inline.query(
      `INSERT INTO inline_users (id, email) VALUES ($1, $2)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email`,
      [user.id, user.email],
    );

    const newSessionId = randomUUID();
    const sessionToken = randomBytes(32).toString('hex');
    const sessionResult = await this.database.inline.query<{ id: string }>(
      `WITH attached AS (
         UPDATE inline_sessions
         SET user_id = $1, token_hash = $2, ip_address = $3, user_agent = $4,
             expires_at = now() + ($7 * interval '1 day'), last_seen_at = now()
         WHERE token_hash = $6 AND user_id IS NULL
           AND expires_at > now() AND revoked_at IS NULL AND deleted_at IS NULL
         RETURNING id
       ), created AS (
         INSERT INTO inline_sessions
           (id, user_id, token_hash, ip_address, user_agent, expires_at)
         SELECT $5, $1, $2, $3, $4, now() + ($7 * interval '1 day')
         WHERE NOT EXISTS (SELECT 1 FROM attached)
         RETURNING id
       )
       SELECT id FROM attached UNION ALL SELECT id FROM created`,
      [
        user.id,
        hashToken(sessionToken),
        ip ?? null,
        userAgent ?? null,
        newSessionId,
        guestSessionToken ? hashToken(guestSessionToken) : null,
        SESSION_TTL_DAYS,
      ],
    );
    const sessionId = sessionResult.rows[0]?.id;
    if (!sessionId) throw new Error('Unable to create the authenticated session.');
    await this.writeInlineActivity(user.id, sessionId, 'user_signed_in', ip, userAgent);
    await this.writeAudit(user.id, 'user_signed_in', ip, userAgent);
    return { token: sessionToken, userId: user.id, email: user.email };
  }

  async findUser(token: string): Promise<{ id: string; email: string } | undefined> {
    const result = await this.database.inline.query<{ id: string; email: string }>(
      `SELECT u.id, u.email
       FROM inline_sessions s
       JOIN inline_users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND s.revoked_at IS NULL`,
      [hashToken(token)],
    );
    return result.rows[0];
  }

  async logout(token: string | undefined, ip: string | undefined, userAgent: string | undefined) {
    if (token) {
      const result = await this.database.inline.query<{ user_id: string; id: string }>(
        `UPDATE inline_sessions SET revoked_at = now()
         WHERE token_hash = $1 AND revoked_at IS NULL
         RETURNING user_id, id`,
        [hashToken(token)],
      );
      const session = result.rows[0];
      if (session?.user_id) {
        await this.writeInlineActivity(
          session.user_id,
          session.id,
          'user_signed_out',
          ip,
          userAgent,
        );
        await this.writeAudit(session.user_id, 'user_signed_out', ip, userAgent);
      }
    }
  }

  cookieOptions() {
    return {
      httpOnly: true,
      secure: this.secureCookies,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    };
  }

  private async writeAudit(
    userId: string,
    action: string,
    ip: string | undefined,
    userAgent: string | undefined,
  ): Promise<void> {
    await this.database.auth.query(
      `INSERT INTO auth_audit (id, user_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), userId, action, ip ?? null, userAgent ?? null],
    );
  }

  private async writeInlineActivity(
    userId: string,
    sessionId: string,
    action: string,
    ip: string | undefined,
    userAgent: string | undefined,
  ): Promise<void> {
    await this.database.inline.query(
      `INSERT INTO inline_activities (id, user_id, session_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), userId, sessionId, action, ip ?? null, userAgent ?? null],
    );
  }
}
