import {
  BadRequestException,
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { GenerateDto } from './generate.dto';
import { GenerateService } from './generate.service';
import { OptionalSessionGuard } from '../sessions/session.guard';
import type { SessionRequest } from '../sessions/session.types';

const SESSION_TTL_DAYS = 30;

@Controller('generate')
export class GenerateController {
  constructor(
    private readonly generateService: GenerateService,
    private readonly database: DatabaseService,
  ) {}

  @Post()
  @UseGuards(OptionalSessionGuard)
  async generate(
    @Body() dto: GenerateDto,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ip = request.ip ?? request.socket?.remoteAddress ?? null;
    if (!ip) throw new BadRequestException('The request IP address is unavailable.');
    const userAgentValue = request.headers['user-agent'];
    const userAgent = Array.isArray(userAgentValue) ? userAgentValue[0] : userAgentValue ?? null;
    let quotaReserved = false;
    let sessionId = request.sessionId;
    let scriptVersion: number | null = null;

    try {
      if (!request.auth) {
        const quota = await this.database.inline.query<{ diagrams_used: number }>(
          `INSERT INTO trial_usage (ip_address, diagrams_used)
           VALUES ($1, 1)
           ON CONFLICT (ip_address) DO UPDATE SET
             diagrams_used = trial_usage.diagrams_used + 1,
             updated_at = now()
           WHERE trial_usage.diagrams_used < 3
           RETURNING diagrams_used`,
          [ip],
        );
        if (!quota.rows[0]) {
          throw new HttpException(
            'The free trial allows 3 diagrams per IP address.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        quotaReserved = true;
      }

      if (!sessionId) {
        sessionId = randomUUID();
        const token = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const title = dto.prompt.trim().replace(/\s+/g, ' ').slice(0, 120);
        await this.database.inline.query(
          `INSERT INTO inline_sessions
             (id, user_id, token_hash, title, ip_address, user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, now() + ($7 * interval '1 day'))`,
          [
            sessionId,
            request.auth?.userId ?? null,
            tokenHash,
            title || 'New conversation',
            ip,
            userAgent,
            SESSION_TTL_DAYS,
          ],
        );
        response.cookie('inline_session', token, {
          httpOnly: true,
          secure:
            process.env.COOKIE_SECURE === 'true' ||
            (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false'),
          sameSite: 'lax',
          path: '/',
          maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
        });
      } else {
        await this.database.inline.query(
          `UPDATE inline_sessions
           SET last_seen_at = now(),
               title = CASE
                 WHEN title = 'New conversation' THEN LEFT($2, 120)
                 ELSE title
               END
           WHERE id = $1`,
          [sessionId, dto.prompt.trim().replace(/\s+/g, ' ')],
        );
      }

      await this.database.inline.query(
        `INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'user', $3)`,
        [randomUUID(), sessionId, dto.prompt],
      );
      const result = await this.generateService.generate(
        dto.prompt,
        dto.type,
        dto.currentSource,
        sessionId,
        dto.currentVersion,
      );
      await this.database.inline.query(
        `INSERT INTO token_consumption
           (id, session_id, model, input_tokens, output_tokens, total_tokens)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          sessionId,
          result.tokenUsage.model,
          result.tokenUsage.inputTokens,
          result.tokenUsage.outputTokens,
          result.tokenUsage.totalTokens,
        ],
      );
      const assistantContent =
        result.outcome === 'out_of_scope'
          ? result.message
          : result.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
            ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
            : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
      await this.database.inline.query(
        `INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'assistant', $3)`,
        [randomUUID(), sessionId, assistantContent],
      );

      if (result.outcome === 'out_of_scope') {
        await this.releaseTrial(ip, quotaReserved);
        quotaReserved = false;
        return { ...result, sessionId, scriptVersion: null };
      }

      const client = await this.database.inline.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [sessionId]);
        const versionResult = await client.query<{ next_version: number }>(
          'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM scripts WHERE session_id = $1',
          [sessionId],
        );
        const version = versionResult.rows[0]?.next_version;
        if (version === undefined) throw new Error('Unable to allocate a script version.');
        scriptVersion = version;
        await client.query(
          `INSERT INTO scripts (id, session_id, version, diagram_type, prompt, source)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [randomUUID(), sessionId, version, dto.type, dto.prompt, result.yaml],
        );
        await client.query(
          `INSERT INTO inline_activities
             (id, user_id, session_id, action, ip_address, user_agent, details)
           VALUES ($1, $2, $3, 'diagram_generated', $4, $5, $6)`,
          [
            randomUUID(),
            request.auth?.userId ?? null,
            sessionId,
            ip,
            userAgent,
            JSON.stringify({ type: dto.type, version, attempts: result.attempts }),
          ],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      quotaReserved = false;
      return { ...result, sessionId, scriptVersion };
    } catch (error) {
      await this.releaseTrial(ip, quotaReserved);
      throw error;
    }
  }

  private async releaseTrial(ip: string | null, reserved: boolean): Promise<void> {
    if (!reserved || !ip) return;
    await this.database.inline.query(
      `UPDATE trial_usage
       SET diagrams_used = GREATEST(diagrams_used - 1, 0), updated_at = now()
       WHERE ip_address = $1`,
      [ip],
    );
  }
}