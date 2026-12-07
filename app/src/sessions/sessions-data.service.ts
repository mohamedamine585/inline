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
  DELETE_MESSAGES_FOR_SESSIONS_SQL,
  INSERT_CONVERSATION_DELETED_ACTIVITY_SQL,
  INSERT_ACTIVITY_SQL,
  INSERT_SCRIPT_SAVED_ACTIVITY_SQL,
  LIST_ACTIVITY_SQL,
  type ActivityRow,
} from './activities.sql';
import {
  INSERT_MESSAGE_SQL,
  LIST_MESSAGES_SQL,
  type MessageRow,
} from './messages.sql';
import {
  DELETE_SCRIPTS_FOR_SESSIONS_SQL,
  FIND_SCRIPT_SQL,
  INSERT_SCRIPT_VERSION_SQL,
  LIST_SCRIPTS_SQL,
  NEXT_SCRIPT_VERSION_SQL,
  type ScriptRow,
  type ScriptSummaryRow,
} from './scripts.sql';
import {
  ACTIVATE_SESSION_SQL,
  COUNT_SESSIONS_FOR_GUEST_SQL,
  COUNT_SESSIONS_FOR_USER_SQL,
  FIND_SESSION_AUTH_SQL,
  FIND_SESSION_OWNER_FOR_GUEST_SQL,
  FIND_SESSION_OWNER_FOR_USER_SQL,
  FIND_SESSION_SQL,
  INSERT_SESSION_SQL,
  LIST_SESSION_IDS_FOR_USER_SQL,
  LIST_SESSIONS_FOR_GUEST_SQL,
  LIST_SESSIONS_FOR_USER_SQL,
  RENAME_SESSION_SQL,
  SEARCH_SESSIONS_FOR_GUEST_SQL,
  SEARCH_SESSIONS_FOR_USER_SQL,
  SOFT_DELETE_SESSIONS_SQL,
  TOUCH_SESSION_LAST_SEEN_SQL,
  USAGE_FOR_GUEST_SQL,
  USAGE_FOR_USER_SQL,
  type GuestUsageRow,
  type SessionAuthRow,
  type SessionOwnerRow,
  type SessionRow,
  type SessionSummaryRow,
  type SignedInUsageRow,
} from './sessions.sql';
import {
  LIST_TOKEN_CONSUMPTION_SQL,
  type TokenConsumptionRow,
} from './token-consumption.sql';
import {
  FIND_USER_PROFILE_SQL,
  UPDATE_USER_DISPLAY_NAME_SQL,
  type UserProfileRow,
} from './users.sql';

@Injectable()
export class SessionsDataService {
  constructor(private readonly database: DatabaseService) {}

  async listSessionsForUser(userId: string): Promise<SessionSummaryRow[]> {
    const result = await this.database.inline.query<SessionSummaryRow>(
      LIST_SESSIONS_FOR_USER_SQL,
      [userId],
    );
    return result.rows;
  }

  async listSessionsForGuest(sessionId: string): Promise<SessionSummaryRow[]> {
    const result = await this.database.inline.query<SessionSummaryRow>(
      LIST_SESSIONS_FOR_GUEST_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async countSessionsForUser(
    userId: string,
    searchTerm: string,
  ): Promise<number> {
    const result = await this.database.inline.query<{ total: number }>(
      COUNT_SESSIONS_FOR_USER_SQL,
      [userId, searchTerm],
    );
    return result.rows[0]?.total ?? 0;
  }

  async searchSessionsForUser(
    userId: string,
    searchTerm: string,
    limit: number,
    offset: number,
  ): Promise<SessionSummaryRow[]> {
    const result = await this.database.inline.query<SessionSummaryRow>(
      SEARCH_SESSIONS_FOR_USER_SQL,
      [userId, searchTerm, limit, offset],
    );
    return result.rows;
  }

  async countSessionsForGuest(
    sessionId: string,
    searchTerm: string,
  ): Promise<number> {
    const result = await this.database.inline.query<{ total: number }>(
      COUNT_SESSIONS_FOR_GUEST_SQL,
      [sessionId, searchTerm],
    );
    return result.rows[0]?.total ?? 0;
  }

  async searchSessionsForGuest(
    sessionId: string,
    searchTerm: string,
    limit: number,
    offset: number,
  ): Promise<SessionSummaryRow[]> {
    const result = await this.database.inline.query<SessionSummaryRow>(
      SEARCH_SESSIONS_FOR_GUEST_SQL,
      [sessionId, searchTerm, limit, offset],
    );
    return result.rows;
  }

  async getUsageForUser(userId: string): Promise<SignedInUsageRow | undefined> {
    const result = await this.database.inline.query<SignedInUsageRow>(
      USAGE_FOR_USER_SQL,
      [userId],
    );
    return result.rows[0];
  }

  async getUsageForGuest(
    ipAddress: string,
  ): Promise<GuestUsageRow | undefined> {
    const result = await this.database.inline.query<GuestUsageRow>(
      USAGE_FOR_GUEST_SQL,
      [ipAddress],
    );
    return result.rows[0];
  }

  async findUserProfile(userId: string): Promise<UserProfileRow | undefined> {
    const result = await this.database.inline.query<UserProfileRow>(
      FIND_USER_PROFILE_SQL,
      [userId],
    );
    return result.rows[0];
  }

  async updateUserDisplayName(
    userId: string,
    displayName: string,
  ): Promise<UserProfileRow | undefined> {
    const result = await this.database.inline.query<UserProfileRow>(
      UPDATE_USER_DISPLAY_NAME_SQL,
      [displayName, userId],
    );
    return result.rows[0];
  }

  async createSession(input: {
    id: string;
    userId: string | null;
    tokenHash: string;
    title: string;
    ipAddress: string | null;
    userAgent: string | null;
    ttlDays: number;
  }): Promise<SessionRow | undefined> {
    const result = await this.database.inline.query<SessionRow>(
      INSERT_SESSION_SQL,
      [
        input.id,
        input.userId,
        input.tokenHash,
        input.title,
        input.ipAddress,
        input.userAgent,
        input.ttlDays,
      ],
    );
    return result.rows[0];
  }

  async activateSession(input: {
    id: string;
    tokenHash: string;
    ttlDays: number;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<SessionRow | undefined> {
    const result = await this.database.inline.query<SessionRow>(
      ACTIVATE_SESSION_SQL,
      [
        input.tokenHash,
        input.ttlDays,
        input.ipAddress,
        input.userAgent,
        input.id,
      ],
    );
    return result.rows[0];
  }

  async findSession(id: string): Promise<SessionRow | undefined> {
    const result = await this.database.inline.query<SessionRow>(
      FIND_SESSION_SQL,
      [id],
    );
    return result.rows[0];
  }

  async renameSession(
    id: string,
    title: string,
  ): Promise<SessionRow | undefined> {
    const result = await this.database.inline.query<SessionRow>(
      RENAME_SESSION_SQL,
      [title, id],
    );
    return result.rows[0];
  }

  async listSessionIdsForUser(userId: string): Promise<string[]> {
    const result = await this.database.inline.query<{ id: string }>(
      LIST_SESSION_IDS_FOR_USER_SQL,
      [userId],
    );
    return result.rows.map((row) => row.id);
  }

  async findSessionOwnerForUser(
    id: string,
    userId: string,
  ): Promise<SessionOwnerRow | undefined> {
    const result = await this.database.inline.query<SessionOwnerRow>(
      FIND_SESSION_OWNER_FOR_USER_SQL,
      [id, userId],
    );
    return result.rows[0];
  }

  async findSessionOwnerForGuest(
    id: string,
  ): Promise<SessionOwnerRow | undefined> {
    const result = await this.database.inline.query<SessionOwnerRow>(
      FIND_SESSION_OWNER_FOR_GUEST_SQL,
      [id],
    );
    return result.rows[0];
  }

  async findSessionAuth(
    tokenHash: string,
  ): Promise<SessionAuthRow | undefined> {
    const result = await this.database.inline.query<SessionAuthRow>(
      FIND_SESSION_AUTH_SQL,
      [tokenHash],
    );
    return result.rows[0];
  }

  async touchSessionLastSeen(id: string): Promise<void> {
    await this.database.inline.query(TOUCH_SESSION_LAST_SEEN_SQL, [id]);
  }

  async listMessages(sessionId: string): Promise<MessageRow[]> {
    const result = await this.database.inline.query<MessageRow>(
      LIST_MESSAGES_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async insertMessage(input: {
    id: string;
    sessionId: string;
    content: string;
  }): Promise<MessageRow | undefined> {
    const result = await this.database.inline.query<MessageRow>(
      INSERT_MESSAGE_SQL,
      [input.id, input.sessionId, input.content],
    );
    return result.rows[0];
  }

  async listActivity(sessionId: string): Promise<ActivityRow[]> {
    const result = await this.database.inline.query<ActivityRow>(
      LIST_ACTIVITY_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async insertActivity(input: {
    id: string;
    userId: string | null;
    sessionId: string;
    action: string;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<void> {
    await this.database.inline.query(INSERT_ACTIVITY_SQL, [
      input.id,
      input.userId,
      input.sessionId,
      input.action,
      input.ipAddress,
      input.userAgent,
    ]);
  }

  async listScripts(sessionId: string): Promise<ScriptSummaryRow[]> {
    const result = await this.database.inline.query<ScriptSummaryRow>(
      LIST_SCRIPTS_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async findScript(
    sessionId: string,
    version: number,
  ): Promise<ScriptRow | undefined> {
    const result = await this.database.inline.query<ScriptRow>(
      FIND_SCRIPT_SQL,
      [sessionId, version],
    );
    return result.rows[0];
  }

  async listTokenConsumption(
    sessionId: string,
  ): Promise<TokenConsumptionRow[]> {
    const result = await this.database.inline.query<TokenConsumptionRow>(
      LIST_TOKEN_CONSUMPTION_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async addScriptVersion(input: {
    id: string;
    sessionId: string;
    userId: string | null;
    type: 'class' | 'activity';
    prompt: string;
    source: string;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<ScriptRow | undefined> {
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
      const scriptResult = await client.query<ScriptRow>(
        INSERT_SCRIPT_VERSION_SQL,
        [
          input.id,
          input.sessionId,
          version,
          input.type,
          input.prompt,
          input.source,
        ],
      );
      await client.query(INSERT_SCRIPT_SAVED_ACTIVITY_SQL, [
        randomUUID(),
        input.userId,
        input.sessionId,
        input.ipAddress,
        input.userAgent,
        JSON.stringify({ version }),
      ]);
      await client.query(COMMIT_TRANSACTION_SQL);
      return scriptResult.rows[0];
    } catch (error) {
      await client.query(ROLLBACK_TRANSACTION_SQL);
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteSessions(
    ids: string[],
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<number> {
    if (!ids.length) return 0;

    const client = await this.database.inline.connect();
    try {
      await client.query(BEGIN_TRANSACTION_SQL);
      const deleted = await client.query<{
        id: string;
        user_id: string | null;
      }>(SOFT_DELETE_SESSIONS_SQL, [ids]);
      const deletedIds = deleted.rows.map((row) => row.id);
      if (deletedIds.length) {
        await client.query(DELETE_MESSAGES_FOR_SESSIONS_SQL, [deletedIds]);
        await client.query(DELETE_SCRIPTS_FOR_SESSIONS_SQL, [deletedIds]);
        for (const session of deleted.rows) {
          await client.query(INSERT_CONVERSATION_DELETED_ACTIVITY_SQL, [
            randomUUID(),
            session.user_id,
            session.id,
            ipAddress,
            userAgent,
          ]);
        }
      }
      await client.query(COMMIT_TRANSACTION_SQL);
      return deletedIds.length;
    } catch (error) {
      await client.query(ROLLBACK_TRANSACTION_SQL);
      throw error;
    } finally {
      client.release();
    }
  }
}
