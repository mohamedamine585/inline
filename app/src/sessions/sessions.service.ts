import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import type { SessionRequest } from './session.types';

const SESSION_TTL_DAYS = 30;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionsService {
  private readonly secureCookies: boolean;

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    const cookieSecure = config.get<string>('COOKIE_SECURE');
    this.secureCookies =
      cookieSecure === 'true' ||
      (config.get<string>('NODE_ENV') === 'production' && cookieSecure !== 'false');
  }

  async list(request: SessionRequest) {
    if (request.auth) {
      const result = await this.database.inline.query(
        `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                COUNT(m.id)::int AS message_count,
                MAX(m.created_at) AS last_activity,
                (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                  AS latest_script_version
         FROM inline_sessions s
         LEFT JOIN messages m ON m.session_id = s.id
         WHERE s.user_id = $1 AND s.deleted_at IS NULL
         GROUP BY s.id
         ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC`,
        [request.auth.userId],
      );
      return result.rows;
    }

    if (!request.sessionId) return [];
    const result = await this.database.inline.query(
      `SELECT s.id, s.title, s.created_at, s.last_seen_at,
              COUNT(m.id)::int AS message_count,
              MAX(m.created_at) AS last_activity,
              (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                AS latest_script_version
       FROM inline_sessions s
       LEFT JOIN messages m ON m.session_id = s.id
       WHERE s.id = $1 AND s.user_id IS NULL
         AND s.revoked_at IS NULL AND s.deleted_at IS NULL
       GROUP BY s.id`,
      [request.sessionId],
    );
    return result.rows;
  }

  async search(request: SessionRequest, query: string, page: number, pageSize: number) {
    const searchTerm = query.trim().slice(0, 120);
    const currentPage = Math.max(1, page);
    const limit = Math.min(50, Math.max(1, pageSize));
    const offset = (currentPage - 1) * limit;

    if (request.auth) {
      const parameters = [request.auth.userId, searchTerm, limit, offset];
      const [count, rows] = await Promise.all([
        this.database.inline.query<{ total: number }>(
          `SELECT COUNT(*)::int AS total
           FROM inline_sessions s
           WHERE s.user_id = $1 AND s.deleted_at IS NULL
             AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
               OR EXISTS (
                 SELECT 1 FROM messages m
                 WHERE m.session_id = s.id
                   AND position(lower($2) in lower(m.content)) > 0
               ))`,
          parameters.slice(0, 2),
        ),
        this.database.inline.query(
          `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                  COUNT(m.id)::int AS message_count,
                  MAX(m.created_at) AS last_activity,
                  (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                    AS latest_script_version
           FROM inline_sessions s
           LEFT JOIN messages m ON m.session_id = s.id
           WHERE s.user_id = $1 AND s.deleted_at IS NULL
             AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
               OR EXISTS (
                 SELECT 1 FROM messages matched
                 WHERE matched.session_id = s.id
                   AND position(lower($2) in lower(matched.content)) > 0
               ))
           GROUP BY s.id
           ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC
           LIMIT $3 OFFSET $4`,
          parameters,
        ),
      ]);
      return { items: rows.rows, total: count.rows[0]?.total ?? 0, page: currentPage, pageSize: limit };
    }

    if (!request.sessionId) {
      return { items: [], total: 0, page: currentPage, pageSize: limit };
    }
    const parameters = [request.sessionId, searchTerm, limit, offset];
    const [count, rows] = await Promise.all([
      this.database.inline.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM inline_sessions s
         WHERE s.id = $1 AND s.user_id IS NULL AND s.deleted_at IS NULL
           AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
             OR EXISTS (
               SELECT 1 FROM messages m
               WHERE m.session_id = s.id
                 AND position(lower($2) in lower(m.content)) > 0
             ))`,
        parameters.slice(0, 2),
      ),
      this.database.inline.query(
        `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                COUNT(m.id)::int AS message_count,
                MAX(m.created_at) AS last_activity,
                (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                  AS latest_script_version
         FROM inline_sessions s
         LEFT JOIN messages m ON m.session_id = s.id
         WHERE s.id = $1 AND s.user_id IS NULL AND s.deleted_at IS NULL
           AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
             OR EXISTS (
               SELECT 1 FROM messages matched
               WHERE matched.session_id = s.id
                 AND position(lower($2) in lower(matched.content)) > 0
             ))
         GROUP BY s.id
         LIMIT $3 OFFSET $4`,
        parameters,
      ),
    ]);
    return { items: rows.rows, total: count.rows[0]?.total ?? 0, page: currentPage, pageSize: limit };
  }

  async usage(request: SessionRequest) {
    if (request.auth) {
      const result = await this.database.inline.query<{
        conversation_count: number;
        diagrams_generated: number;
        input_tokens: string;
        output_tokens: string;
        total_tokens: string;
      }>(
        `SELECT
           (SELECT COUNT(*)::int
            FROM inline_sessions
           WHERE user_id = $1 AND deleted_at IS NULL)
              AS conversation_count,
           (SELECT COUNT(*)::int
            FROM inline_activities a
            JOIN inline_sessions s ON s.id = a.session_id
           WHERE s.user_id = $1 AND a.action = 'diagram_generated')
              AS diagrams_generated,
           (SELECT COALESCE(SUM(t.input_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS input_tokens,
           (SELECT COALESCE(SUM(t.output_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS output_tokens,
           (SELECT COALESCE(SUM(t.total_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS total_tokens`,
        [request.auth.userId],
      );
      return {
        signed_in: true,
        email: request.auth.email,
        ...result.rows[0],
        guest_diagrams_used: null,
        guest_diagram_limit: null,
      };
    }

    const ip = this.ipAddress(request);
    const result = ip
      ? await this.database.inline.query<{
          conversation_count: number;
          guest_diagrams_used: number;
          input_tokens: string;
          output_tokens: string;
          total_tokens: string;
        }>(
          `SELECT
             COALESCE((SELECT diagrams_used FROM trial_usage WHERE ip_address = $1), 0)::int
               AS guest_diagrams_used,
             (SELECT COUNT(*)::int FROM inline_sessions
              WHERE ip_address = $1 AND user_id IS NULL
                AND revoked_at IS NULL AND deleted_at IS NULL)
               AS conversation_count,
             (SELECT COALESCE(SUM(t.input_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS input_tokens,
             (SELECT COALESCE(SUM(t.output_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS output_tokens,
             (SELECT COALESCE(SUM(t.total_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS total_tokens`,
          [ip],
        )
      : undefined;
    const usage = result?.rows[0];
    const diagramsUsed = usage?.guest_diagrams_used ?? 0;
    return {
      signed_in: false,
      email: null,
      conversation_count: usage?.conversation_count ?? 0,
      diagrams_generated: diagramsUsed,
      input_tokens: usage?.input_tokens ?? '0',
      output_tokens: usage?.output_tokens ?? '0',
      total_tokens: usage?.total_tokens ?? '0',
      guest_diagrams_used: diagramsUsed,
      guest_diagram_limit: 3,
    };
  }

  async getProfile(request: SessionRequest) {
    if (!request.auth) throw new UnauthorizedException('Sign in to view your profile.');
    const result = await this.database.inline.query<{
      id: string;
      email: string;
      display_name: string;
    }>(
      'SELECT id, email, display_name FROM inline_users WHERE id = $1',
      [request.auth.userId],
    );
    const profile = result.rows[0];
    if (!profile) throw new NotFoundException('Profile not found.');
    return profile;
  }

  async updateProfile(displayName: string, request: SessionRequest) {
    if (!request.auth) throw new UnauthorizedException('Sign in to update your profile.');
    const normalizedName = displayName.trim();
    if (!normalizedName) throw new BadRequestException('Username cannot be blank.');
    const result = await this.database.inline.query<{
      id: string;
      email: string;
      display_name: string;
    }>(
      `UPDATE inline_users SET display_name = $1
       WHERE id = $2
       RETURNING id, email, display_name`,
      [normalizedName, request.auth.userId],
    );
    const profile = result.rows[0];
    if (!profile) throw new NotFoundException('Profile not found.');
    return profile;
  }

  async create(title: string | undefined, request: SessionRequest) {
    const sessionId = randomUUID();
    const token = randomBytes(32).toString('hex');
    const ip = this.ipAddress(request);
    const userAgent = this.userAgent(request);
    const result = await this.database.inline.query(
      `INSERT INTO inline_sessions
         (id, user_id, token_hash, title, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, now() + ($7 * interval '1 day'))
       RETURNING id, title, created_at, last_seen_at`,
      [
        sessionId,
        request.auth?.userId ?? null,
        hashToken(token),
        title?.trim() || 'New conversation',
        ip,
        userAgent,
        SESSION_TTL_DAYS,
      ],
    );
    await this.writeActivity(
      request.auth?.userId ?? null,
      sessionId,
      'conversation_created',
      ip,
      userAgent,
    );
    return { session: result.rows[0], token };
  }

  async activate(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const token = randomBytes(32).toString('hex');
    const result = await this.database.inline.query(
      `UPDATE inline_sessions
       SET token_hash = $1, expires_at = now() + ($2 * interval '1 day'),
           revoked_at = NULL, last_seen_at = now(), ip_address = $3, user_agent = $4
       WHERE id = $5
       RETURNING id, title, created_at, last_seen_at`,
      [hashToken(token), SESSION_TTL_DAYS, this.ipAddress(request), this.userAgent(request), id],
    );
    const session = result.rows[0];
    if (!session) throw new NotFoundException('Conversation not found.');
    await this.writeActivity(
      request.auth?.userId ?? null,
      id,
      'conversation_activated',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return { session, token };
  }

  async get(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, title, created_at, last_seen_at
       FROM inline_sessions WHERE id = $1`,
      [id],
    );
    return result.rows[0];
  }

  async rename(id: string, title: string, request: SessionRequest) {
    const session = await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `UPDATE inline_sessions SET title = $1
       WHERE id = $2
       RETURNING id, title, created_at, last_seen_at`,
      [title.trim(), id],
    );
    await this.writeActivity(
      session.user_id,
      id,
      'conversation_renamed',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return result.rows[0];
  }

  async delete(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.deleteSessions([id], request);
  }

  async deleteAll(request: SessionRequest) {
    let sessionIds: string[] = [];
    if (request.auth) {
      const result = await this.database.inline.query<{ id: string }>(
        `SELECT id FROM inline_sessions
         WHERE user_id = $1 AND deleted_at IS NULL`,
        [request.auth.userId],
      );
      sessionIds = result.rows.map((row) => row.id);
    } else if (request.sessionId) {
      await this.requireOwnedSession(request.sessionId, request);
      sessionIds = [request.sessionId];
    }
    return this.deleteSessions(sessionIds, request);
  }

  async listMessages(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, role, content, created_at
       FROM messages WHERE session_id = $1
       ORDER BY created_at, id`,
      [id],
    );
    return result.rows;
  }

  async addMessage(id: string, content: string, request: SessionRequest) {
    const session = await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `INSERT INTO messages (id, session_id, role, content)
       VALUES ($1, $2, 'user', $3)
       RETURNING id, role, content, created_at`,
      [randomUUID(), id, content],
    );
    await this.writeActivity(
      session.user_id,
      id,
      'message_added',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return result.rows[0];
  }

  async listActivity(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, action, ip_address, user_agent, details, created_at
       FROM inline_activities WHERE session_id = $1
       ORDER BY created_at, id`,
      [id],
    );
    return result.rows;
  }

  async listScripts(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, version, diagram_type, prompt, created_at
       FROM scripts WHERE session_id = $1
       ORDER BY version DESC`,
      [id],
    );
    return result.rows;
  }

  async listTokenConsumption(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, model, input_tokens, output_tokens, total_tokens, created_at
       FROM token_consumption WHERE session_id = $1
       ORDER BY created_at, id`,
      [id],
    );
    return result.rows;
  }

  async getScript(id: string, version: number, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const result = await this.database.inline.query(
      `SELECT id, version, diagram_type, prompt, source, created_at
       FROM scripts WHERE session_id = $1 AND version = $2`,
      [id, version],
    );
    const script = result.rows[0];
    if (!script) throw new NotFoundException('Script version not found.');
    return script;
  }

  async addScript(id: string, type: 'class' | 'activity', source: string, prompt: string, request: SessionRequest) {
    const session = await this.requireOwnedSession(id, request);
    const client = await this.database.inline.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [id]);
      const versionResult = await client.query<{ next_version: number }>(
        'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM scripts WHERE session_id = $1',
        [id],
      );
      const version = versionResult.rows[0]?.next_version;
      if (version === undefined) throw new Error('Unable to allocate a script version.');
      const scriptResult = await client.query(
        `INSERT INTO scripts (id, session_id, version, diagram_type, prompt, source)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, version, diagram_type, prompt, source, created_at`,
        [randomUUID(), id, version, type, prompt, source],
      );
      await client.query(
        `INSERT INTO inline_activities
           (id, user_id, session_id, action, ip_address, user_agent, details)
         VALUES ($1, $2, $3, 'script_saved', $4, $5, $6)`,
        [
          randomUUID(),
          session.user_id,
          id,
          this.ipAddress(request),
          this.userAgent(request),
          JSON.stringify({ version }),
        ],
      );
      await client.query('COMMIT');
      return scriptResult.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async deleteSessions(ids: string[], request: SessionRequest) {
    if (!ids.length) return { deleted: 0 };

    const client = await this.database.inline.connect();
    try {
      await client.query('BEGIN');
      const deleted = await client.query<{ id: string; user_id: string | null }>(
        `UPDATE inline_sessions SET deleted_at = now()
         WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL
         RETURNING id, user_id`,
        [ids],
      );
      const deletedIds = deleted.rows.map((row) => row.id);
      if (deletedIds.length) {
        for (const table of ['messages', 'scripts']) {
          await client.query(`DELETE FROM ${table} WHERE session_id = ANY($1::uuid[])`, [
            deletedIds,
          ]);
        }
        for (const session of deleted.rows) {
          await client.query(
            `INSERT INTO inline_activities
               (id, user_id, session_id, action, ip_address, user_agent)
             VALUES ($1, $2, $3, 'conversation_deleted', $4, $5)`,
            [
              randomUUID(),
              session.user_id,
              session.id,
              this.ipAddress(request),
              this.userAgent(request),
            ],
          );
        }
      }
      await client.query('COMMIT');
      return { deleted: deletedIds.length };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  sessionCookieOptions() {
    return {
      httpOnly: true,
      secure: this.secureCookies,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    };
  }

  private async requireOwnedSession(id: string, request: SessionRequest) {
    if (request.auth) {
      const result = await this.database.inline.query<{ user_id: string | null }>(
        `SELECT user_id FROM inline_sessions
         WHERE id = $1 AND user_id = $2
           AND deleted_at IS NULL`,
        [id, request.auth.userId],
      );
      const session = result.rows[0];
      if (!session) throw new NotFoundException('Conversation not found.');
      return session;
    }

    if (!request.sessionId || request.sessionId !== id) {
      throw new UnauthorizedException('Sign in to access this conversation.');
    }
    const result = await this.database.inline.query<{ user_id: string | null }>(
      `SELECT user_id FROM inline_sessions
       WHERE id = $1 AND user_id IS NULL
         AND revoked_at IS NULL AND deleted_at IS NULL`,
      [id],
    );
    const session = result.rows[0];
    if (!session) throw new NotFoundException('Conversation not found.');
    return session;
  }

  private async writeActivity(
    userId: string | null,
    sessionId: string,
    action: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<void> {
    await this.database.inline.query(
      `INSERT INTO inline_activities (id, user_id, session_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), userId, sessionId, action, ip, userAgent],
    );
  }

  private ipAddress(request: SessionRequest): string | null {
    return request.ip ?? request.socket?.remoteAddress ?? null;
  }

  private userAgent(request: SessionRequest): string | null {
    const value = request.headers['user-agent'];
    return Array.isArray(value) ? value[0] ?? null : value ?? null;
  }
}
