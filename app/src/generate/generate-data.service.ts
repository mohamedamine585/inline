import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import {
  ADVISORY_LOCK_SQL,
  BEGIN_TRANSACTION_SQL,
  COMMIT_TRANSACTION_SQL,
  ROLLBACK_TRANSACTION_SQL,
} from '../database/transaction.sql';
import {
  INSERT_ASSISTANT_MESSAGE_SQL,
  INSERT_DIAGRAM_GENERATED_ACTIVITY_SQL,
  INSERT_SCRIPT_SQL,
  INSERT_SESSION_SQL,
  INSERT_TOKEN_CONSUMPTION_SQL,
  INSERT_USER_MESSAGE_SQL,
  NEXT_SCRIPT_VERSION_SQL,
  RELEASE_TRIAL_USAGE_SQL,
  RESERVE_TRIAL_USAGE_SQL,
  TOUCH_SESSION_SQL,
} from './generate.sql';

@Injectable()
export class GenerateDataService {
  constructor(private readonly database: DatabaseService) {}

  /** Reserves one guest diagram for the IP; false when the trial is exhausted. */
  async reserveTrialUsage(ipAddress: string): Promise<boolean> {
    const quota = await this.database.inline.query<{ diagrams_used: number }>(
      RESERVE_TRIAL_USAGE_SQL,
      [ipAddress],
    );
    return Boolean(quota.rows[0]);
  }

  async releaseTrialUsage(ipAddress: string): Promise<void> {
    await this.database.inline.query(RELEASE_TRIAL_USAGE_SQL, [ipAddress]);
  }

  async createSession(input: {
    id: string;
    userId: string | null;
    tokenHash: string;
    title: string;
    ipAddress: string;
    userAgent: string | null;
    ttlDays: number;
  }): Promise<void> {
    await this.database.inline.query(INSERT_SESSION_SQL, [
      input.id,
      input.userId,
      input.tokenHash,
      input.title,
      input.ipAddress,
      input.userAgent,
      input.ttlDays,
    ]);
  }

  async touchSession(input: { id: string; title: string }): Promise<void> {
    await this.database.inline.query(TOUCH_SESSION_SQL, [
      input.id,
      input.title,
    ]);
  }

  async insertMessage(input: {
    id: string;
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
  }): Promise<void> {
    await this.database.inline.query(
      input.role === 'user'
        ? INSERT_USER_MESSAGE_SQL
        : INSERT_ASSISTANT_MESSAGE_SQL,
      [input.id, input.sessionId, input.content],
    );
  }

  async insertTokenConsumption(input: {
    id: string;
    sessionId: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  }): Promise<void> {
    await this.database.inline.query(INSERT_TOKEN_CONSUMPTION_SQL, [
      input.id,
      input.sessionId,
      input.model,
      input.inputTokens,
      input.outputTokens,
      input.totalTokens,
    ]);
  }

  /** Allocates the next script version and saves script + activity atomically. */
  async saveGeneratedScript(input: {
    id: string;
    sessionId: string;
    userId: string | null;
    type: 'class' | 'activity';
    prompt: string;
    source: string;
    ipAddress: string;
    userAgent: string | null;
    attempts: number;
  }): Promise<number> {
    const client = await this.database.inline.connect();
    try {
      await client.query(BEGIN_TRANSACTION_SQL);
      await client.query(ADVISORY_LOCK_SQL, [input.sessionId]);
      const versionResult = await client.query<{ next_version: number }>(
        NEXT_SCRIPT_VERSION_SQL,
        [input.sessionId],
      );
      const version = versionResult.rows[0]?.next_version;
      if (version === undefined) {
        throw new Error('Unable to allocate a script version.');
      }
      await client.query(INSERT_SCRIPT_SQL, [
        input.id,
        input.sessionId,
        version,
        input.type,
        input.prompt,
        input.source,
      ]);
      await client.query(INSERT_DIAGRAM_GENERATED_ACTIVITY_SQL, [
        randomUUID(),
        input.userId,
        input.sessionId,
        input.ipAddress,
        input.userAgent,
        JSON.stringify({
          type: input.type,
          version,
          attempts: input.attempts,
        }),
      ]);
      await client.query(COMMIT_TRANSACTION_SQL);
      return version;
    } catch (error) {
      await client.query(ROLLBACK_TRANSACTION_SQL);
      throw error;
    } finally {
      client.release();
    }
  }
}
